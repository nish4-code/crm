import { router } from '@inertiajs/react';
import {
    Activity,
    BarChart3,
    Inbox,
    LayoutDashboard,
    MessageSquare,
    ReceiptText,
    Repeat,
    Settings,
    Shield,
    Users,
    Webhook,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatSoles } from '@/lib/utils';

interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

interface ClienteSearchItem {
    id: string;
    nombre_completo: string;
    documento: string | null;
}

interface DeudaSearchItem {
    id: string;
    concepto: string;
    monto_cents: number;
    saldo_pendiente_cents?: number;
    cliente_nombre: string;
}

const navItems = [
    { label: 'Centro de mando', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Mesa de conciliación', href: '/revision', icon: Inbox },
    { label: 'Cartera de deudas', href: '/deudas', icon: ReceiptText },
    { label: 'Clientes 360°', href: '/clientes', icon: Users },
    { label: 'Planes y suscripciones', href: '/suscripciones', icon: Repeat },
    { label: 'Cobranza omnicanal', href: '/cobranza', icon: MessageSquare },
    { label: 'Reportes financieros', href: '/reportes', icon: BarChart3 },
    { label: 'Cuentas y dispositivos', href: '/configuracion/cuentas', icon: Settings },
    { label: 'Equipo y sucursales', href: '/configuracion/equipo', icon: Shield },
    { label: 'Integraciones y webhooks', href: '/configuracion/integraciones', icon: Webhook },
    { label: 'Salud del sistema', href: '/configuracion/sistema', icon: Activity },
];

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [clientes, setClientes] = useState<ClienteSearchItem[]>([]);
    const [deudas, setDeudas] = useState<DeudaSearchItem[]>([]);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                onOpenChange(!open);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (!open) {
            setQuery('');
            return;
        }

        const q = query.trim();
        if (q.length < 2) {
            setClientes([]);
            setDeudas([]);
            return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ q });
            Promise.all([
                fetch(`/buscar/clientes?${params.toString()}`, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                }).then((r) => (r.ok ? r.json() : { data: [] })),
                fetch(`/buscar/deudas-disponibles?${params.toString()}`, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                }).then((r) => (r.ok ? r.json() : { data: [] })),
            ])
                .then(([cRes, dRes]: [{ data?: ClienteSearchItem[] }, { data?: DeudaSearchItem[] }]) => {
                    setClientes((cRes.data ?? []).slice(0, 6));
                    setDeudas((dRes.data ?? []).slice(0, 6));
                })
                .catch(() => {});
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [open, query]);

    const navigate = (href: string) => {
        onOpenChange(false);
        router.get(href);
    };

    const filteredNav = navItems.filter((item) =>
        query.trim() === '' ? true : item.label.toLowerCase().includes(query.trim().toLowerCase())
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl overflow-hidden p-0">
                <DialogHeader className="sr-only">
                    <DialogTitle>Búsqueda rápida</DialogTitle>
                    <DialogDescription>Busca clientes, deudas o módulos del sistema</DialogDescription>
                </DialogHeader>
                <Command shouldFilter={false}>
                    <CommandInput
                        placeholder="Buscar cliente, DNI, deuda o módulo..."
                        value={query}
                        onValueChange={setQuery}
                    />
                    <CommandList className="max-h-96">
                        <CommandEmpty>No se encontraron resultados.</CommandEmpty>

                        {clientes.length > 0 && (
                            <CommandGroup heading="Clientes">
                                {clientes.map((c) => (
                                    <CommandItem
                                        key={`cliente-${c.id}`}
                                        value={`cliente-${c.id}`}
                                        onSelect={() => navigate(`/clientes?q=${encodeURIComponent(c.documento || c.nombre_completo)}`)}
                                    >
                                        <Users className="mr-2 h-4 w-4 text-blue-700" />
                                        <span className="flex-1 truncate font-medium text-slate-900">
                                            {c.nombre_completo}
                                        </span>
                                        {c.documento && (
                                            <span className="text-xs text-slate-500 tabular-nums">
                                                DNI {c.documento}
                                            </span>
                                        )}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {deudas.length > 0 && (
                            <CommandGroup heading="Deudas abiertas">
                                {deudas.map((d) => (
                                    <CommandItem
                                        key={`deuda-${d.id}`}
                                        value={`deuda-${d.id}`}
                                        onSelect={() => navigate(`/deudas?q=${encodeURIComponent(d.cliente_nombre)}`)}
                                    >
                                        <ReceiptText className="mr-2 h-4 w-4 text-amber-600" />
                                        <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                            <span className="truncate text-slate-900">
                                                {d.cliente_nombre} · {d.concepto}
                                            </span>
                                            <span className="text-xs font-semibold tabular-nums text-slate-700">
                                                {formatSoles(d.saldo_pendiente_cents ?? d.monto_cents)}
                                            </span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {(clientes.length > 0 || deudas.length > 0) && filteredNav.length > 0 && (
                            <div className="my-1 h-px bg-slate-100" />
                        )}

                        {filteredNav.length > 0 && (
                            <CommandGroup heading="Módulos del sistema">
                                {filteredNav.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <CommandItem
                                            key={item.href}
                                            value={item.href}
                                            onSelect={() => navigate(item.href)}
                                        >
                                            <Icon className="mr-2 h-4 w-4 text-slate-500" />
                                            <span>{item.label}</span>
                                        </CommandItem>
                                    );
                                })}
                            </CommandGroup>
                        )}
                    </CommandList>
                </Command>
            </DialogContent>
        </Dialog>
    );
}

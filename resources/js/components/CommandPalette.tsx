import { router } from '@inertiajs/react';
import {
    Activity,
    BarChart3,
    Inbox,
    LayoutDashboard,
    MessageSquare,
    Palette,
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

interface ClientSearchItem {
    id: string;
    full_name: string;
    document_number: string | null;
}

interface DebtSearchItem {
    id: string;
    concept: string;
    amount_cents: number;
    pending_balance_cents?: number;
    client_name: string;
}

const navItems = [
    { label: 'Centro de mando', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Mesa de conciliación', href: '/reconciliation', icon: Inbox },
    { label: 'Cartera de deudas', href: '/debts', icon: ReceiptText },
    { label: 'Clientes 360°', href: '/clients', icon: Users },
    { label: 'Planes y suscripciones', href: '/subscriptions', icon: Repeat },
    { label: 'Cobranza omnicanal', href: '/collections', icon: MessageSquare },
    { label: 'Reportes financieros', href: '/reports', icon: BarChart3 },
    { label: 'Cuentas y dispositivos', href: '/settings/accounts', icon: Settings },
    { label: 'Marca y portal', href: '/settings/brand', icon: Palette },
    { label: 'Equipo y sucursales', href: '/settings/team', icon: Shield },
    { label: 'Integraciones y webhooks', href: '/settings/integrations', icon: Webhook },
    { label: 'Salud del sistema', href: '/settings/system', icon: Activity },
];

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [clients, setClients] = useState<ClientSearchItem[]>([]);
    const [debts, setDebts] = useState<DebtSearchItem[]>([]);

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
            setClients([]);
            setDebts([]);
            return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ q });
            Promise.all([
                fetch(`/search/clients?${params.toString()}`, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                }).then((r) => (r.ok ? r.json() : { data: [] })),
                fetch(`/search/available-debts?${params.toString()}`, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                }).then((r) => (r.ok ? r.json() : { data: [] })),
            ])
                .then(([cRes, dRes]: [{ data?: ClientSearchItem[] }, { data?: DebtSearchItem[] }]) => {
                    setClients((cRes.data ?? []).slice(0, 6));
                    setDebts((dRes.data ?? []).slice(0, 6));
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

                        {clients.length > 0 && (
                            <CommandGroup heading="Clientes">
                                {clients.map((c) => (
                                    <CommandItem
                                        key={`client-${c.id}`}
                                        value={`client-${c.id}`}
                                        onSelect={() => navigate(`/clients/${c.id}`)}
                                    >
                                        <Users className="mr-2 h-4 w-4 text-zinc-700" />
                                        <span className="flex-1 truncate font-medium text-zinc-900">
                                            {c.full_name}
                                        </span>
                                        {c.document_number && (
                                            <span className="text-xs text-zinc-500 tabular-nums">
                                                DNI {c.document_number}
                                            </span>
                                        )}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {debts.length > 0 && (
                            <CommandGroup heading="Deudas abiertas">
                                {debts.map((d) => (
                                    <CommandItem
                                        key={`debt-${d.id}`}
                                        value={`debt-${d.id}`}
                                        onSelect={() => navigate(`/debts/${d.id}`)}
                                    >
                                        <ReceiptText className="mr-2 h-4 w-4 text-amber-600" />
                                        <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                            <span className="truncate text-zinc-900">
                                                {d.client_name} · {d.concept}
                                            </span>
                                            <span className="text-xs font-semibold tabular-nums text-zinc-700">
                                                {formatSoles(d.pending_balance_cents ?? d.amount_cents)}
                                            </span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {(clients.length > 0 || debts.length > 0) && filteredNav.length > 0 && (
                            <div className="my-1 h-px bg-zinc-100" />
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
                                            <Icon className="mr-2 h-4 w-4 text-zinc-500" />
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

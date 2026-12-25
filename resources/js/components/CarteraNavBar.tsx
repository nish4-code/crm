import { Link, usePage } from '@inertiajs/react';
import { Banknote, MessageSquare, ReceiptText, Repeat } from 'lucide-react';
import { cn } from '@/lib/utils';

const carteraTabs = [
    { label: 'Deudas y cuotas', href: '/deudas', icon: ReceiptText },
    { label: 'Planes y suscripciones', href: '/suscripciones', icon: Repeat },
    { label: 'Cobranza activa', href: '/cobranza', icon: MessageSquare },
    { label: 'Turnos de caja', href: '/caja', icon: Banknote },
];

export function CarteraNavBar() {
    const { url } = usePage();

    return (
        <div className="mb-5 flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white p-1.5">
            {carteraTabs.map((tab) => {
                const active = url.startsWith(tab.href);
                const Icon = tab.icon;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                            active
                                ? 'bg-zinc-900 text-white shadow-xs'
                                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                        )}
                    >
                        <Icon className={cn('h-3.5 w-3.5', active ? 'text-white' : 'text-zinc-400')} />
                        {tab.label}
                    </Link>
                );
            })}
        </div>
    );
}

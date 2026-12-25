import { Link, usePage } from '@inertiajs/react';
import { Activity, BellRing, Settings, Shield, Webhook } from 'lucide-react';
import { cn } from '@/lib/utils';

const configTabs = [
    { label: 'Cuentas y dispositivos', href: '/configuracion/cuentas', icon: Settings },
    { label: 'Alertas y envíos', href: '/configuracion/alertas', icon: BellRing },
    { label: 'Equipo y sucursales', href: '/configuracion/equipo', icon: Shield },
    { label: 'Integraciones y webhooks', href: '/configuracion/integraciones', icon: Webhook },
    { label: 'Salud del sistema', href: '/configuracion/sistema', icon: Activity },
];

export function ConfigNavBar() {
    const { url } = usePage();

    return (
        <div className="mb-5 flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1.5 sm:flex-wrap">
            {configTabs.map((tab) => {
                const active = url.startsWith(tab.href);
                const Icon = tab.icon;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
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

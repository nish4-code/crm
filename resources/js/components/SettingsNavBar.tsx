import { Link, usePage } from '@inertiajs/react';
import { Activity, BellRing, Palette, Settings, Shield, Webhook } from 'lucide-react';
import { cn } from '@/lib/utils';

const settingsTabs = [
    { label: 'Cuentas y dispositivos', href: '/settings/accounts', icon: Settings },
    { label: 'Marca y portal', href: '/settings/brand', icon: Palette },
    { label: 'Alertas y envíos', href: '/settings/alerts', icon: BellRing },
    { label: 'Equipo y sucursales', href: '/settings/team', icon: Shield },
    { label: 'Integraciones y webhooks', href: '/settings/integrations', icon: Webhook },
    { label: 'Salud del sistema', href: '/settings/system', icon: Activity },
];

export function SettingsNavBar() {
    const { url } = usePage();

    return (
        <div className="mb-5 flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1.5 sm:flex-wrap">
            {settingsTabs.map((tab) => {
                const active = url.startsWith(tab.href);
                const Icon = tab.icon;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                            active
                                ? 'bg-[var(--kobra-accent)] text-white shadow-xs'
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

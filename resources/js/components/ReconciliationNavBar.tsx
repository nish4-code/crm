import { Link, usePage } from '@inertiajs/react';
import { FileCheck2, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

const tabs = [
    { label: 'Pagos digitales', href: '/reconciliation', exact: true, icon: Inbox },
    { label: 'Vouchers del portal', href: '/reconciliation/vouchers', exact: false, icon: FileCheck2 },
];

export function ReconciliationNavBar() {
    const { url } = usePage();
    const cleanUrl = url.split('?')[0];

    return (
        <div className="mb-5 flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1.5 sm:flex-wrap">
            {tabs.map((tab) => {
                const active = tab.exact ? cleanUrl === tab.href : cleanUrl.startsWith(tab.href);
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

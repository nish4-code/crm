import { Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Inbox,
    LayoutDashboard,
    LogOut,
    ReceiptText,
    Settings,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface AppLayoutProps {
    title: string;
    subtitle?: string;
    actions?: ReactNode;
    children: ReactNode;
}

const primaryNav = [
    { label: 'Panel', href: '/dashboard', icon: LayoutDashboard, mobile: true },
    { label: 'Revision', href: '/revision', icon: Inbox, mobile: true, showBadge: true },
    { label: 'Deudas', href: '/deudas', icon: ReceiptText, mobile: true },
    { label: 'Clientes', href: '/clientes', icon: Users, mobile: true },
    { label: 'Reportes', href: '/reportes', icon: BarChart3, mobile: false },
];

const configNav = [
    { label: 'Cuentas y dispositivos', href: '/configuracion/cuentas', icon: Settings },
];

export default function AppLayout({ title, subtitle, actions, children }: AppLayoutProps) {
    const { url, props } = usePage<SharedProps>();
    const pendingReviewCount = props.nav?.pending_review_count ?? 0;
    const user = props.auth?.user;

    useEffect(() => {
        const success = props.flash?.success;
        const error = props.flash?.error;
        const undoPagoId = props.flash?.undo_pago_id;

        if (success) {
            if (undoPagoId) {
                toast.success(success, {
                    duration: 8000,
                    action: {
                        label: 'Deshacer',
                        onClick: () => {
                            router.post(`/revision/${undoPagoId}/deshacer`, {}, { preserveScroll: true });
                        },
                    },
                });
            } else {
                toast.success(success);
            }
        }

        if (error) {
            toast.error(error);
        }
    }, [props.flash?.success, props.flash?.error, props.flash?.undo_pago_id]);

    const userInitials = (user?.name ?? 'U')
        .split(' ')
        .slice(0, 2)
        .map((part) => part[0])
        .join('');

    return (
        <div className="min-h-screen bg-[#f8f8f7] text-neutral-900">
            <Toaster position="bottom-right" richColors />

            <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-neutral-200/90 bg-white lg:flex">
                <div className="flex h-14 items-center gap-2.5 border-b border-neutral-200/80 px-4">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-600 text-white">
                        <Wallet className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 leading-tight">
                        <p className="truncate text-sm font-bold tracking-tight text-neutral-900">
                            Cobros
                        </p>
                        <p className="truncate text-[11px] text-neutral-500">
                            {user?.empresa_nombre ?? 'Panel operativo'}
                        </p>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
                    <div className="space-y-1">
                        <p className="px-2.5 pb-1 text-xs font-medium text-neutral-400">
                            Operaciones
                        </p>
                        {primaryNav.map((item) => {
                            const active = url.startsWith(item.href);
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={cn(
                                        'flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                                        active
                                            ? 'bg-orange-50 text-orange-700 font-semibold'
                                            : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                                    )}
                                >
                                    <span className="flex items-center gap-2.5">
                                        <Icon
                                            className={cn(
                                                'h-4 w-4',
                                                active ? 'text-orange-600' : 'text-neutral-400'
                                            )}
                                        />
                                        {item.label}
                                    </span>
                                    {item.showBadge && pendingReviewCount > 0 && (
                                        <span
                                            className={cn(
                                                'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums',
                                                active
                                                    ? 'bg-orange-600 text-white'
                                                    : 'bg-orange-100 text-orange-700'
                                            )}
                                        >
                                            {pendingReviewCount}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </div>

                    <div className="space-y-1">
                        <p className="px-2.5 pb-1 text-xs font-medium text-neutral-400">
                            Configuracion
                        </p>
                        {configNav.map((item) => {
                            const active = url.startsWith(item.href);
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={cn(
                                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                                        active
                                            ? 'bg-orange-50 text-orange-700 font-semibold'
                                            : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                                    )}
                                >
                                    <Icon
                                        className={cn(
                                            'h-4 w-4',
                                            active ? 'text-orange-600' : 'text-neutral-400'
                                        )}
                                    />
                                    {item.label}
                                </Link>
                            );
                        })}
                    </div>
                </div>

                <div className="border-t border-neutral-200/80 p-3">
                    <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-700">
                                {userInitials}
                            </div>
                            <div className="min-w-0 leading-tight">
                                <p className="truncate text-xs font-semibold text-neutral-900">
                                    {user?.name}
                                </p>
                                <p className="truncate text-[11px] text-neutral-500">
                                    {user?.email}
                                </p>
                            </div>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-neutral-400 hover:text-neutral-900"
                            onClick={() => router.post('/logout')}
                            aria-label="Cerrar sesion"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>
            </aside>

            <div className="lg:pl-60">
                <header className="sticky top-0 z-20 border-b border-neutral-200/80 bg-white/95 backdrop-blur-xs">
                    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                        <div className="flex min-w-0 items-baseline gap-3">
                            <h1 className="truncate text-base font-semibold tracking-tight text-neutral-900">
                                {title}
                            </h1>
                            {subtitle && (
                                <p className="hidden truncate text-xs text-neutral-500 md:block">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            {actions}
                            <Link
                                href="/configuracion/cuentas"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 lg:hidden"
                                aria-label="Cuentas y dispositivos"
                            >
                                <Settings className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>
                </header>

                <main className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:pb-10">
                    {children}
                </main>
            </div>

            <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 backdrop-blur-xs lg:hidden">
                <div className="grid grid-cols-4">
                    {primaryNav
                        .filter((item) => item.mobile)
                        .map((item) => {
                        const active = url.startsWith(item.href);
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={cn(
                                    'relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors',
                                    active ? 'text-orange-600' : 'text-neutral-500'
                                )}
                            >
                                <div className="relative">
                                    <Icon className="h-4 w-4" />
                                    {item.showBadge && pendingReviewCount > 0 && (
                                        <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white tabular-nums">
                                            {pendingReviewCount}
                                        </span>
                                    )}
                                </div>
                                <span>{item.label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}

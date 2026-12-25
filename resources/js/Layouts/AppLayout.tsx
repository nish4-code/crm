import { Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Building2,
    Check,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Inbox,
    LayoutDashboard,
    LogOut,
    Menu,
    Palette,
    ReceiptText,
    Search,
    Settings,
    User,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import { CommandPalette } from '@/components/CommandPalette';
import { NotificationsBell } from '@/components/NotificationsBell';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatRoleLabel } from '@/lib/labels';
import { PANEL_THEMES, applyDocumentTheme, type PanelThemeKey } from '@/lib/themes';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface AppLayoutProps {
    title: string;
    subtitle?: string;
    actions?: ReactNode;
    children: ReactNode;
}

const primaryNav = [
    {
        label: 'Inicio',
        href: '/dashboard',
        matches: ['/dashboard'],
        icon: LayoutDashboard,
        mobile: true,
    },
    {
        label: 'Conciliación',
        href: '/reconciliation',
        matches: ['/reconciliation'],
        icon: Inbox,
        mobile: true,
        showBadge: true,
    },
    {
        label: 'Cartera',
        href: '/debts',
        matches: ['/debts', '/subscriptions', '/collections', '/cash-register', '/promises', '/tickets'],
        icon: ReceiptText,
        mobile: true,
    },
    {
        label: 'Clientes',
        href: '/clients',
        matches: ['/clients'],
        icon: Users,
        mobile: true,
    },
    {
        label: 'Reportes',
        href: '/reports',
        matches: ['/reports'],
        icon: BarChart3,
        mobile: false,
    },
];

function resolveBreadcrumb(url: string, title: string): Array<{ label: string; href?: string }> {
    if (url.startsWith('/clients/')) {
        return [{ label: 'Clientes', href: '/clients' }, { label: title }];
    }
    if (url.startsWith('/debts/')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: title }];
    }
    if (url.startsWith('/subscriptions')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: 'Suscripciones' }];
    }
    if (url.startsWith('/collections')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: 'Cobranza activa' }];
    }
    if (url.startsWith('/reconciliation/vouchers')) {
        return [{ label: 'Conciliación', href: '/reconciliation' }, { label: 'Vouchers del portal' }];
    }
    if (url.startsWith('/promises')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: 'Promesas de pago' }];
    }
    if (url.startsWith('/tickets')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: 'Tickets y reclamos' }];
    }
    if (url.startsWith('/cash-register')) {
        return [{ label: 'Cartera', href: '/debts' }, { label: 'Turnos de caja' }];
    }
    if (url.startsWith('/superadmin')) {
        return [{ label: 'Consola Superadmin' }];
    }
    if (url.startsWith('/settings')) {
        return [{ label: 'Configuración', href: '/settings/accounts' }, { label: title }];
    }
    if (url.startsWith('/profile')) {
        return [{ label: 'Mi perfil' }];
    }
    return [{ label: title }];
}

export default function AppLayout({ title, subtitle, actions, children }: AppLayoutProps) {
    const { url, props } = usePage<SharedProps>();
    const initialPending = props.nav?.pending_review_count ?? 0;
    const user = props.auth?.user;

    const [livePendingCount, setLivePendingCount] = useState(initialPending);
    const [collapsed, setCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.localStorage.getItem('crm_sidebar_collapsed') === '1';
    });
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [activeTheme, setActiveTheme] = useState<string>(user?.panel_theme ?? 'cobalt');

    useEffect(() => {
        const nextTheme = user?.panel_theme ?? 'cobalt';
        setActiveTheme(nextTheme);
        applyDocumentTheme(nextTheme);
    }, [user?.panel_theme]);

    const handleQuickThemeChange = (themeKey: PanelThemeKey) => {
        setActiveTheme(themeKey);
        applyDocumentTheme(themeKey);
        router.patch('/settings/theme', { panel_theme: themeKey }, { preserveScroll: true, preserveState: true });
    };

    useEffect(() => {
        setLivePendingCount(initialPending);
    }, [initialPending]);

    const toggleSidebar = () => {
        setCollapsed((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                window.localStorage.setItem('crm_sidebar_collapsed', next ? '1' : '0');
            }
            return next;
        });
    };

    useEffect(() => {
        const success = props.flash?.success;
        const error = props.flash?.error;
        const undoPaymentId = props.flash?.undo_payment_id;

        if (success) {
            if (undoPaymentId) {
                toast.success(success, {
                    duration: 8000,
                    action: {
                        label: 'Deshacer',
                        onClick: () => {
                            router.post(`/reconciliation/${undoPaymentId}/undo`, {}, { preserveScroll: true });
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
    }, [props.flash?.success, props.flash?.error, props.flash?.undo_payment_id]);

    const userInitials = (user?.name ?? 'U')
        .split(' ')
        .slice(0, 2)
        .map((part) => part[0])
        .join('');

    const configActive = url.startsWith('/settings');
    const breadcrumbs = resolveBreadcrumb(url, title);
    const isCompact = user?.table_density === 'compact';

    return (
        <div
            className={cn(
                'min-h-screen bg-[#fafafa] text-zinc-900',
                isCompact ? '[&_td]:py-2 [&_th]:py-2' : ''
            )}
        >
            <Toaster position="bottom-right" richColors />
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

            {mobileMenuOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div
                        className="fixed inset-0 bg-zinc-950/60 backdrop-blur-[2px]"
                        onClick={() => setMobileMenuOpen(false)}
                    />
                    <aside className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[82vw] flex-col border-r border-[var(--kobra-sidebar-border)] bg-[var(--kobra-sidebar-bg)] text-white/80 shadow-2xl">
                        <div className="flex h-14 items-center justify-between border-b border-[var(--kobra-sidebar-border)] px-4">
                            <div className="flex min-w-0 items-center gap-2.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--kobra-sidebar-logo-bg)] text-[var(--kobra-sidebar-logo-fg)]">
                                    <Wallet className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 leading-tight">
                                    <p className="truncate text-sm font-bold text-white">Kobra</p>
                                    <p className="truncate text-[11px] text-zinc-400">
                                        {user?.company_name ?? 'Panel operativo'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(false)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
                                aria-label="Cerrar menú"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                            <div className="space-y-1">
                                {primaryNav.map((item) => {
                                    const active = item.matches.some((prefix) => url.startsWith(prefix));
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className={cn(
                                                'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                                                active
                                                    ? 'bg-zinc-800 text-white font-semibold'
                                                    : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-white'
                                            )}
                                        >
                                            <span className="flex items-center gap-3">
                                                <Icon className="h-4 w-4 shrink-0" />
                                                <span>{item.label}</span>
                                            </span>
                                            {item.showBadge && livePendingCount > 0 && (
                                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-white px-1.5 text-[11px] font-semibold text-zinc-950 tabular-nums">
                                                    {livePendingCount}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>

                            <div className="space-y-1 border-t border-zinc-800/80 pt-4">
                                <Link
                                    href="/settings/accounts"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={cn(
                                        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                                        configActive
                                            ? 'bg-zinc-800 text-white font-semibold'
                                            : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-white'
                                    )}
                                >
                                    <Settings className="h-4 w-4 shrink-0" />
                                    <span>Configuración</span>
                                </Link>
                                {user?.role === 'superadmin' && (
                                    <Link
                                        href="/superadmin"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={cn(
                                            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                                            url.startsWith('/superadmin')
                                                ? 'bg-zinc-800 text-white font-semibold'
                                                : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-white'
                                        )}
                                    >
                                        <Building2 className="h-4 w-4 shrink-0" />
                                        <span>Consola Superadmin</span>
                                    </Link>
                                )}
                            </div>
                        </div>

                        <div className="border-t border-zinc-800/80 p-3">
                            <Link
                                href="/profile"
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-zinc-800/70"
                            >
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-100">
                                    {userInitials}
                                </div>
                                <div className="min-w-0 leading-tight">
                                    <p className="truncate text-xs font-semibold text-zinc-100">{user?.name}</p>
                                    <p className="truncate text-[11px] text-zinc-400">
                                        {formatRoleLabel(user?.role)}
                                    </p>
                                </div>
                            </Link>
                        </div>
                    </aside>
                </div>
            )}

            <aside
                className={cn(
                    'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-[var(--kobra-sidebar-border)] bg-[var(--kobra-sidebar-bg)] text-white/80 transition-all duration-200 lg:flex',
                    collapsed ? 'w-[68px]' : 'w-56'
                )}
            >
                <div className="flex h-14 items-center justify-between border-b border-[var(--kobra-sidebar-border)] px-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--kobra-sidebar-logo-bg)] text-[var(--kobra-sidebar-logo-fg)] shadow-xs">
                            <Wallet className="h-4 w-4" />
                        </div>
                        {!collapsed && (
                            <div className="min-w-0 leading-tight">
                                <p className="truncate text-sm font-bold tracking-tight text-white">
                                    Kobra
                                </p>
                                <p className="truncate text-[11px] text-zinc-400">
                                    {user?.company_name ?? 'Panel operativo'}
                                </p>
                            </div>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-white lg:inline-flex cursor-pointer"
                        aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
                    >
                        {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
                    <div className="space-y-1">
                        {primaryNav.map((item) => {
                            const active = item.matches.some((prefix) => url.startsWith(prefix));
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    title={collapsed ? item.label : undefined}
                                    className={cn(
                                        'group relative flex items-center rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                                        collapsed ? 'justify-center' : 'justify-between',
                                        active
                                            ? 'bg-[var(--kobra-sidebar-active)] text-white font-semibold shadow-xs'
                                            : 'text-white/65 hover:bg-[var(--kobra-sidebar-hover)] hover:text-white'
                                    )}
                                >
                                    {active && (
                                        <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-[var(--kobra-sidebar-indicator)]" />
                                    )}
                                    <span className="flex items-center gap-2.5">
                                        <Icon
                                            className={cn(
                                                'h-4 w-4 shrink-0',
                                                active ? 'text-white' : 'text-white/50 group-hover:text-white'
                                            )}
                                        />
                                        {!collapsed && <span className="truncate">{item.label}</span>}
                                    </span>
                                    {!collapsed && item.showBadge && livePendingCount > 0 && (
                                        <span
                                            className={cn(
                                                'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums',
                                                active
                                                    ? 'bg-white text-zinc-950'
                                                    : 'bg-zinc-800 text-zinc-200'
                                            )}
                                        >
                                            {livePendingCount}
                                        </span>
                                    )}
                                    {collapsed && item.showBadge && livePendingCount > 0 && (
                                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-white" />
                                    )}
                                </Link>
                            );
                        })}
                    </div>

                    <div className="border-t border-[var(--kobra-sidebar-border)] pt-4">
                        <Link
                            href="/settings/accounts"
                            title={collapsed ? 'Configuración' : undefined}
                            className={cn(
                                'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                                collapsed ? 'justify-center' : '',
                                configActive
                                    ? 'bg-[var(--kobra-sidebar-active)] text-white font-semibold shadow-xs'
                                    : 'text-white/65 hover:bg-[var(--kobra-sidebar-hover)] hover:text-white'
                            )}
                        >
                            {configActive && (
                                <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-[var(--kobra-sidebar-indicator)]" />
                            )}
                            <Settings
                                className={cn(
                                    'h-4 w-4 shrink-0',
                                    configActive ? 'text-white' : 'text-white/50 group-hover:text-white'
                                )}
                            />
                            {!collapsed && <span className="truncate">Configuración</span>}
                        </Link>
                    </div>
                </div>

                <div className="border-t border-zinc-800/80 p-2.5">
                    <Link
                        href="/profile"
                        className={cn(
                            'flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-zinc-800/70',
                            collapsed ? 'justify-center' : ''
                        )}
                    >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-100">
                            {userInitials}
                        </div>
                        {!collapsed && (
                            <div className="min-w-0 leading-tight">
                                <p className="truncate text-xs font-semibold text-zinc-100">
                                    {user?.name}
                                </p>
                                <p className="truncate text-[11px] text-zinc-400">
                                    {formatRoleLabel(user?.role)}
                                </p>
                            </div>
                        )}
                    </Link>
                </div>
            </aside>

            <div className={cn('transition-all duration-200', collapsed ? 'lg:pl-[68px]' : 'lg:pl-56')}>
                <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
                    <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
                        <div className="flex min-w-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen(true)}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 lg:hidden cursor-pointer"
                                aria-label="Abrir menú de navegación"
                            >
                                <Menu className="h-4 w-4" />
                            </button>
                            <nav aria-label="Ruta de navegación" className="flex min-w-0 items-center gap-1.5 text-xs">
                            {breadcrumbs.map((crumb, idx) => (
                                <span key={idx} className="flex min-w-0 items-center gap-1.5">
                                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                                    {crumb.href ? (
                                        <Link
                                            href={crumb.href}
                                            className="truncate font-medium text-zinc-500 hover:text-zinc-900"
                                        >
                                            {crumb.label}
                                        </Link>
                                    ) : (
                                        <span className="truncate font-semibold text-zinc-900">
                                            {crumb.label}
                                        </span>
                                    )}
                                </span>
                            ))}
                        </nav>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            <button
                                type="button"
                                onClick={() => setPaletteOpen(true)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 transition-colors hover:border-zinc-300 hover:bg-white hover:text-zinc-700 md:w-auto md:gap-2 md:px-2.5 md:text-xs cursor-pointer"
                                aria-label="Búsqueda rápida"
                            >
                                <Search className="h-3.5 w-3.5" />
                                <span className="hidden md:inline">Buscar...</span>
                                <kbd className="hidden rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 md:inline">
                                    Ctrl K
                                </kbd>
                            </button>

                            <NotificationsBell onPendingCountChange={setLivePendingCount} />

                            <Popover open={userMenuOpen} onOpenChange={setUserMenuOpen}>
                                <PopoverTrigger asChild>
                                    <button
                                        type="button"
                                        className="inline-flex h-8 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                                    >
                                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--kobra-accent)] text-[10px] font-bold text-white">
                                            {userInitials}
                                        </span>
                                        <span className="hidden max-w-28 truncate sm:inline">
                                            {user?.name}
                                        </span>
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent align="end" className="w-60 p-1.5">
                                    <div className="border-b border-zinc-100 px-2.5 py-2">
                                        <p className="truncate text-xs font-semibold text-zinc-900">{user?.name}</p>
                                        <p className="truncate text-[11px] text-zinc-500">{user?.email}</p>
                                    </div>
                                    <div className="border-b border-zinc-100 px-2.5 py-2.5">
                                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
                                            <Palette className="h-3 w-3" />
                                            Color del panel
                                        </p>
                                        <div className="flex items-center gap-1.5">
                                            {PANEL_THEMES.map((theme) => {
                                                const selected = activeTheme === theme.key;
                                                return (
                                                    <button
                                                        key={theme.key}
                                                        type="button"
                                                        title={theme.label}
                                                        onClick={() => handleQuickThemeChange(theme.key)}
                                                        className={cn(
                                                            'flex h-6 w-6 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer',
                                                            selected ? 'ring-2 ring-zinc-900 ring-offset-1' : ''
                                                        )}
                                                        style={{ backgroundColor: theme.accentHex }}
                                                        aria-label={`Tema ${theme.label}`}
                                                    >
                                                        {selected && <Check className="h-3 w-3 text-white" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <div className="space-y-0.5 pt-1">
                                        <Link
                                            href="/profile"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                                        >
                                            <User className="h-3.5 w-3.5 text-zinc-700" />
                                            Mi perfil y seguridad
                                        </Link>
                                        {user?.role === 'superadmin' && (
                                            <Link
                                                href="/superadmin"
                                                onClick={() => setUserMenuOpen(false)}
                                                className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                                            >
                                                <Building2 className="h-3.5 w-3.5 text-zinc-700" />
                                                Consola Superadmin
                                            </Link>
                                        )}
                                        <Link
                                            href="/settings/accounts"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                                        >
                                            <Settings className="h-3.5 w-3.5 text-zinc-500" />
                                            Configuración
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => router.post('/logout')}
                                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                                        >
                                            <LogOut className="h-3.5 w-3.5" />
                                            Cerrar sesión
                                        </button>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                </header>

                <main className="w-full px-4 py-5 pb-24 sm:px-6 lg:pb-8">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-bold tracking-tight text-zinc-900">
                                {title}
                            </h1>
                            {subtitle && (
                                <p className="mt-0.5 text-xs text-zinc-500">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                    </div>

                    {children}
                </main>
            </div>

            <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur-xs lg:hidden">
                <div className="grid grid-cols-4">
                    {primaryNav
                        .filter((item) => item.mobile)
                        .map((item) => {
                            const active = item.matches.some((prefix) => url.startsWith(prefix));
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={cn(
                                        'relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors',
                                        active ? 'text-zinc-950 font-semibold' : 'text-zinc-400'
                                    )}
                                >
                                    <div className="relative">
                                        <Icon className="h-4 w-4" />
                                        {item.showBadge && livePendingCount > 0 && (
                                            <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-bold text-white tabular-nums">
                                                {livePendingCount}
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

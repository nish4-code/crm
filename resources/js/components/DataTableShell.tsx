import { useEffect, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { TableCell, TableRow } from '@/components/ui/table';
import { PaginationBar } from '@/components/PaginationBar';
import { cn } from '@/lib/utils';
import type { PaginatedData } from '@/types';

export interface DataTableFilterOption {
    value: string;
    label: string;
    count?: number;
}

export function getRowNumber(index: number, from?: number | null): number {
    return (from ?? 1) + index;
}

export function useTableSelection<T extends number | string>(visibleIds: T[]) {
    const [selectedIds, setSelectedIds] = useState<T[]>([]);

    useEffect(() => {
        setSelectedIds((prev) => prev.filter((id) => visibleIds.includes(id)));
    }, [visibleIds.join(',')]);

    const allChecked = visibleIds.length > 0 && selectedIds.length === visibleIds.length;

    const toggleAll = (checked: boolean) => {
        setSelectedIds(checked ? [...visibleIds] : []);
    };

    const toggleRow = (id: T) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const clearSelection = () => setSelectedIds([]);

    return {
        selectedIds,
        setSelectedIds,
        allChecked,
        toggleAll,
        toggleRow,
        clearSelection,
    };
}

interface DataTableShellProps<T = unknown> {
    title?: string;
    description?: string;
    searchValue?: string;
    onSearchChange?: (value: string) => void;
    searchPlaceholder?: string;
    filterOptions?: DataTableFilterOption[];
    activeFilter?: string;
    onFilterChange?: (value: string) => void;
    filters?: ReactNode;
    toolbarRight?: ReactNode;
    selectedCount?: number;
    onClearSelection?: () => void;
    selectionActions?: ReactNode;
    paginated?: PaginatedData<T>;
    totalCount?: number;
    itemLabel?: string;
    children: ReactNode;
    className?: string;
}

export function DataTableShell<T = unknown>({
    title,
    description,
    searchValue,
    onSearchChange,
    searchPlaceholder = 'Buscar...',
    filterOptions,
    activeFilter,
    onFilterChange,
    filters,
    toolbarRight,
    selectedCount = 0,
    onClearSelection,
    selectionActions,
    paginated,
    totalCount,
    itemLabel = 'registros',
    children,
    className,
}: DataTableShellProps<T>) {
    const hasHeader = Boolean(title || description);
    const hasToolbar = Boolean(
        onSearchChange || (filterOptions && filterOptions.length > 0) || filters || toolbarRight
    );

    return (
        <div className={cn('overflow-hidden rounded-xl border border-zinc-200 bg-white', className)}>
            {hasHeader && (
                <div className="border-b border-zinc-100 px-4 py-3">
                    {title && <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>}
                    {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
                </div>
            )}

            {hasToolbar && (
                <div className="flex flex-col gap-3 border-b border-zinc-100 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                        {filterOptions && filterOptions.length > 0 && onFilterChange && (
                            <div className="inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-lg border border-zinc-200/80 bg-zinc-100/70 p-0.5 sm:flex-wrap">
                                {filterOptions.map((opt) => {
                                    const isActive = activeFilter === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => onFilterChange(opt.value)}
                                            className={cn(
                                                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                                isActive
                                                    ? 'bg-zinc-900 text-white shadow-xs'
                                                    : 'text-zinc-600 hover:bg-white/80 hover:text-zinc-900'
                                            )}
                                        >
                                            <span>{opt.label}</span>
                                            {opt.count !== undefined && (
                                                <span
                                                    className={cn(
                                                        'tabular-nums text-[11px]',
                                                        isActive ? 'text-zinc-300' : 'text-zinc-400'
                                                    )}
                                                >
                                                    {opt.count}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        {filters}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
                        {onSearchChange && (
                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                                <Input
                                    value={searchValue ?? ''}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="h-8 bg-white pl-8 pr-7 text-xs border-zinc-200"
                                />
                                {searchValue && searchValue.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => onSearchChange('')}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                                        aria-label="Limpiar búsqueda"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        )}
                        {toolbarRight}
                    </div>
                </div>
            )}

            {selectedCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-xs text-zinc-700">
                    <span className="font-medium tabular-nums">
                        {selectedCount === 1
                            ? '1 registro seleccionado'
                            : `${selectedCount} registros seleccionados`}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        {selectionActions}
                        {onClearSelection && (
                            <button
                                type="button"
                                onClick={onClearSelection}
                                className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
                            >
                                Limpiar selección
                            </button>
                        )}
                    </div>
                </div>
            )}

            {children}

            {paginated ? (
                <PaginationBar paginated={paginated} itemLabel={itemLabel} embedded />
            ) : totalCount !== undefined ? (
                <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/60 px-4 py-2.5 text-xs text-zinc-600">
                    <span className="tabular-nums">
                        {totalCount === 0
                            ? `0 ${itemLabel}`
                            : `Mostrando ${totalCount} ${itemLabel}`}
                    </span>
                </div>
            ) : null}
        </div>
    );
}

interface TableEmptyRowProps {
    colSpan: number;
    icon?: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
}

export function TableEmptyRow({ colSpan, icon, title, description, action }: TableEmptyRowProps) {
    return (
        <TableRow className="hover:bg-transparent">
            <TableCell colSpan={colSpan} className="py-12 text-center">
                <div className="mx-auto flex max-w-sm flex-col items-center gap-1.5">
                    {icon && <div className="mb-1 text-zinc-300">{icon}</div>}
                    <p className="text-sm font-medium text-zinc-700">{title}</p>
                    {description && <p className="text-xs text-zinc-500">{description}</p>}
                    {action && <div className="mt-2">{action}</div>}
                </div>
            </TableCell>
        </TableRow>
    );
}

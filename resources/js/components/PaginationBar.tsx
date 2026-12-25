import { router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PaginatedData } from '@/types';

interface PaginationBarProps<T> {
    paginated: PaginatedData<T>;
    itemLabel?: string;
    embedded?: boolean;
}

export function PaginationBar<T>({ paginated, itemLabel = 'registros', embedded = false }: PaginationBarProps<T>) {
    const visit = (url: string | null) => {
        if (!url) return;
        router.get(url, {}, { preserveState: true, preserveScroll: true });
    };

    const containerClass = embedded
        ? 'flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/60 px-4 py-2.5 text-xs text-zinc-600'
        : 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-600';

    return (
        <div className={containerClass}>
            <span className="tabular-nums">
                {paginated.total === 0
                    ? `0 ${itemLabel}`
                    : `Mostrando ${paginated.from ?? 0} a ${paginated.to ?? 0} de ${paginated.total} ${itemLabel}`}
            </span>
            <div className="flex items-center gap-2">
                <span className="tabular-nums text-zinc-500">
                    Página {paginated.current_page} de {Math.max(1, paginated.last_page)}
                </span>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    disabled={!paginated.prev_page_url}
                    onClick={() => visit(paginated.prev_page_url)}
                >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    disabled={!paginated.next_page_url}
                    onClick={() => visit(paginated.next_page_url)}
                >
                    Siguiente
                    <ChevronRight className="h-3.5 w-3.5" />
                </Button>
            </div>
        </div>
    );
}

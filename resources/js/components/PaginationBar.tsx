import { router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PaginatedData } from '@/types';

interface PaginationBarProps<T> {
    paginated: PaginatedData<T>;
}

export function PaginationBar<T>({ paginated }: PaginationBarProps<T>) {
    if (paginated.last_page <= 1) {
        return null;
    }

    const visit = (url: string | null) => {
        if (!url) return;
        router.get(url, {}, { preserveState: true, preserveScroll: true });
    };

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200/90 bg-white px-4 py-2.5 text-xs text-neutral-600">
            <span className="tabular-nums">
                Mostrando {paginated.from ?? 0} a {paginated.to ?? 0} de {paginated.total} registros
            </span>
            <div className="flex items-center gap-2">
                <span className="tabular-nums text-neutral-500">
                    Página {paginated.current_page} de {paginated.last_page}
                </span>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!paginated.prev_page_url}
                    onClick={() => visit(paginated.prev_page_url)}
                >
                    <ChevronLeft className="h-4 w-4" />
                    Anterior
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!paginated.next_page_url}
                    onClick={() => visit(paginated.next_page_url)}
                >
                    Siguiente
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}
